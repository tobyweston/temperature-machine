package bad.robot.temperature

import io.circe._

object SensorReading {
  implicit def jsonEncoder: Encoder[SensorReading] = new Encoder[SensorReading] {
    def apply(sensor: SensorReading): Json = Json.obj(
      ("name", Json.fromString(sensor.name)),
      ("temperature", Temperature.encoder(sensor.temperature))
    )
  }

  implicit def jsonDecoder: Decoder[SensorReading] = {
    Decoder(cursor => for {
      name        <- cursor.get[String]("name")
      temperature <- cursor.get[Temperature]("temperature")
    } yield SensorReading(name, temperature))
  }

  implicit class ListSensorTemperatureOps(temperatures: List[SensorReading]) {
    /** Leaves out sensors that couldn't be read, unless none could */
    def average: SensorReading = temperatures.filterNot(_.temperature.celsius.isNaN) match {
      case Nil if temperatures.nonEmpty => SensorReading("Average", Temperature(Double.NaN))
      case Nil           => SensorReading("Unknown", Temperature(0.0))
      case sensor :: Nil => SensorReading(sensor.name, sensor.temperature)
      case working       => SensorReading("Average", working.map(_.temperature).reduce(_ + _) / working.length)
    }
  }
}

case class SensorReading(name: String, temperature: Temperature)
