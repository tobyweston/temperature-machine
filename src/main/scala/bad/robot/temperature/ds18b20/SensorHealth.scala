package bad.robot.temperature.ds18b20

import java.time.temporal.ChronoUnit.{SECONDS => seconds}
import java.time.{Clock, Instant}

import bad.robot.temperature.{CrcFailure, Error, FileError}
import io.circe.Encoder
import io.circe.generic.semiauto._

import scala.collection.mutable

object SensorHealth {
  val Hours = 24

  def apply(clock: Clock = Clock.systemUTC): SensorHealth = new SensorHealth(clock)
}

/**
  * Counts how often each sensor fails to give a reading. It's only kept in memory, to spare the SD card, so starts again
  * when we do.
  */
class SensorHealth(clock: Clock) {

  import SensorHealth._

  private class History {
    val hours: mutable.Map[Long, Reads] = mutable.Map()
    var lastGood: Option[Instant] = None
    var lastFault: Option[String] = None
  }

  private val sensors: mutable.LinkedHashMap[String, History] = mutable.LinkedHashMap()

  /** So a sensor that never works is still reported */
  def watch(sensor: String): Unit = synchronized {
    sensors.getOrElseUpdate(sensor, new History)
  }

  def succeeded(sensor: String): Unit = synchronized {
    val history = count(sensor, Reads(1, 0))
    history.lastGood = Some(clock.instant())
  }

  def failed(sensor: String, error: Error): Unit = synchronized {
    val history = count(sensor, Reads(1, 1))
    history.lastFault = Some(describe(error))
  }

  def report: List[SensorReport] = synchronized {
    val now = clock.instant()
    val thisHour = hourOf(now)
    sensors.toList.map { case (name, history) =>
      SensorReport(
        name,
        history.lastGood.map(instant => seconds.between(instant, now).max(0)),
        history.lastFault,
        (thisHour - Hours + 1 to thisHour).map(history.hours.getOrElse(_, Reads(0, 0))).toList
      )
    }
  }

  private def count(sensor: String, reads: Reads): History = {
    val history = sensors.getOrElseUpdate(sensor, new History)
    val hour = hourOf(clock.instant())
    if (!history.hours.contains(hour)) {
      // a Pi's clock can be wrong until it's been online, so drop anything ahead of us too
      history.hours.filterInPlace((other, _) => other > hour - Hours && other < hour)
    }
    history.hours.update(hour, history.hours.getOrElse(hour, Reads(0, 0)) + reads)
    history
  }

  private def hourOf(instant: Instant): Long = Math.floorDiv(instant.getEpochSecond, 3600L)

  private def describe(error: Error): String = error match {
    case CrcFailure() => "Checksum error"
    case FileError(_) => "Not connected"
    case _            => "Unreadable data"
  }
}

object Reads {
  implicit val encoder: Encoder[Reads] = deriveEncoder[Reads]
}

case class Reads(total: Long, failed: Long) {
  def +(other: Reads) = Reads(total + other.total, failed + other.failed)
}

object SensorReport {
  implicit val encoder: Encoder[SensorReport] = deriveEncoder[SensorReport]
}

/**
  * @param lastGood how many seconds ago it last gave a reading
  * @param hours    the last 24 hours, oldest first. The last one is the hour we're in
  */
case class SensorReport(name: String, lastGood: Option[Long], lastFault: Option[String], hours: List[Reads])
