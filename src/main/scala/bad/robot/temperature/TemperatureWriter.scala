package bad.robot.temperature

import bad.robot.temperature.task.FixedTimeMeasurement


trait TemperatureWriter {
  def write(measurement: Measurement): Either[Error, Unit]
}

trait FixedTimeMeasurementWriter {
  def write(measurement: FixedTimeMeasurement): Either[Error, List[SensorReading]]
}
