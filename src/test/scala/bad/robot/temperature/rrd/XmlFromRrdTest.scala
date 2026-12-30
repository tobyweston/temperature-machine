package bad.robot.temperature.rrd

import java.io.File

import org.rrd4j.core.RrdDb
import org.specs2.mutable.Specification

import scala.Double.NaN
import scala.concurrent.duration.Duration

class XmlFromRrdTest extends Specification {
  sequential

  val hosts = List(Host("bedroom"), Host("lounge"))
  val frequency = Seconds(30)
  val lastReading = Seconds(1487668855)

  // 31 days from one sensor in the bedroom; the lounge never reports
  def databaseEnding(lastReading: Seconds): File = {
    val file = File.createTempFile("test", ".rrd")
    val start = lastReading - Seconds(aDay.toSeconds * 31)
    RrdFile(hosts, frequency, file).create(start - Seconds(1))
    val database = RrdDb.of(file.getAbsolutePath)
    val sample = database.createSample()
    val missing = Array.fill(database.getDsCount - 1)(NaN)
    Iterator.iterate(start.value)(_ + frequency.value).takeWhile(_ <= lastReading.value).foreach { time =>
      sample.setTime(time)
      sample.setValues((20.0 +: missing)*)
      sample.update()
    }
    database.close()
    file
  }

  def exported(file: File, period: Duration, until: Seconds = lastReading) = {
    // as if the server has just restarted
    DataSources.updated = Set[String]()
    ChartJson.parse(Xml(until - Seconds(period.toSeconds), until, hosts, file).xml)
  }

  def secondsApart(series: Series) = series.data.map(_._1.toLong).sliding(2).map(pair => pair(1) - pair(0)).toSet

  "Only sensors with recorded values are exported, even just after a restart" >> {
    val file = databaseEnding(lastReading)
    forall(List(aDay, aWeek, aMonth)) { period =>
      exported(file, period).map(_.name) must_== List("bedroom-sensor-1")
    }
  }

  "Each period is exported at its archive's resolution, whenever the export runs" >> {
    // archives line up with the clock, and the last reading is up to 30 seconds old when an export happens
    val examples = for {
      minutes <- List(0, 13, 31, 59, 75, 119)
      late    <- List(0, 1, 29)
    } yield (lastReading + Seconds(minutes * 60), late)

    forall(examples.groupBy(_._1).toList) { case (latest, lateness) =>
      val file = databaseEnding(latest)
      forall(lateness.map(_._2)) { late =>
        val now = latest + Seconds(late)
        secondsApart(exported(file, aDay, now).head) must_== Set(30L)
        secondsApart(exported(file, aWeek, now).head) must_== Set(3600L)
        secondsApart(exported(file, aMonth, now).head) must_== Set(7200L)
      }
    }
  }
}
