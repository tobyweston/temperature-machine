package bad.robot.temperature.ds18b20

import java.time.{Clock, Duration, Instant}

import bad.robot.logging.Log
import bad.robot.temperature.AutoClosing._
import bad.robot.temperature._
import bad.robot.temperature.ds18b20.SensorFile._
import bad.robot.temperature.ds18b20.SensorReader._
import bad.robot.temperature.rrd.Host
import bad.robot.temperature.rrd.Seconds.{apply => _, _}

import scala.collection.mutable
import scala.io.Source
import cats.syntax.all._


object SensorReader {

  /** How long to repeat a sensor's last reading for when it stops working. Most failures are over by the next read. */
  val Patience = Duration.ofMinutes(1)

  val Missing = Temperature(Double.NaN)

  def apply(host: Host, files: List[SensorFile], health: SensorHealth = SensorHealth(), clock: Clock = Clock.systemUTC) =
    new SensorReader(host, files, health, clock)

  private def nameOf(file: SensorFile): String = Option(file.getParentFile).getOrElse(file).getName

  private val toTemperature: SensorFile => Either[Error, Temperature] = file => {
    for {
      lines       <- Either.catchNonFatal(closingAfterUse(Source.fromFile(file))(_.getLines().toList)).leftMap(FileError(_))
      data        <- lines.headOption.toRight(UnexpectedError("Problem reading file, is it empty?"))
      temperature <- Parser.parse(data)
    } yield temperature
  }

  private case class Good(temperature: Temperature, at: Instant)

}

/**
  * A sensor that can't be read doesn't stop the others. It keeps its place in the measurement, as temperatures are stored
  * by position: leaving it out would record the next sensor's temperatures as its own.
  */
class SensorReader(host: Host, sensors: List[SensorFile], health: SensorHealth, clock: Clock) extends TemperatureReader {

  private val latest: mutable.Map[String, Good] = mutable.Map()
  private val failing: mutable.Set[String] = mutable.Set()

  sensors.foreach(file => health.watch(nameOf(file)))

  def read: Either[Error, Measurement] = {
    for {
      files    <- Either.cond(sensors.nonEmpty, sensors, FailedToFindFile(BaseFolder))
      results   = files.map(file => nameOf(file) -> toTemperature(file))
      _         = results.foreach { case (name, result) => record(name, result) }
      _        <- results.collectFirst { case (_, Right(_)) => () }.toRight(results.collectFirst { case (_, Left(error)) => error }.get)
    } yield Measurement(host, now(), results.map { case (name, result) => SensorReading(name, result.getOrElse(recent(name))) })
  }

  private def record(name: String, result: Either[Error, Temperature]): Unit = result match {
    case Right(temperature) =>
      health.succeeded(name)
      latest.update(name, Good(temperature, clock.instant()))
      failing.remove(name)
    case Left(error) =>
      health.failed(name, error)
      // once, rather than every second until it's fixed
      if (failing.add(name)) Log.error(s"Failed to read sensor $name: ${error.message}")
  }

  private def recent(name: String): Temperature = {
    latest.get(name).filter(_.at.isAfter(clock.instant().minus(Patience))).fold(Missing)(_.temperature)
  }

}
