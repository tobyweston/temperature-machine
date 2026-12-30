package bad.robot.temperature.ds18b20

import bad.robot.temperature.AutoClosing._
import bad.robot.temperature._
import bad.robot.temperature.ds18b20.SensorFile._
import bad.robot.temperature.ds18b20.SensorReader._
import bad.robot.temperature.rrd.Host
import bad.robot.temperature.rrd.Seconds.{apply => _, _}

import scala.io.Source
import cats.syntax.all._


object SensorReader {

  def apply(host: Host, files: List[SensorFile]) = new SensorReader(host, files)

  private val toReading: SensorFile => Either[Error, SensorReading] = file => {
    for {
      lines       <- Either.catchNonFatal(closingAfterUse(Source.fromFile(file))(_.getLines().toList)).leftMap(FileError(_))
      data        <- lines.headOption.toRight(UnexpectedError("Problem reading file, is it empty?"))
      temperature <- Parser.parse(data)
    } yield SensorReading(file.getParentFile.getName, temperature)
  }

}

class SensorReader(host: Host, sensors: List[SensorFile]) extends TemperatureReader {

  def read: Either[Error, Measurement] = {
    for {
      files         <- Either.cond(sensors.nonEmpty, sensors, FailedToFindFile(BaseFolder))
      temperatures  <- files.traverse(toReading)
    } yield Measurement(host, now(), temperatures)
  }

}
