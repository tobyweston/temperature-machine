package bad.robot.temperature


trait TemperatureReader {
  def read: Either[Error, Measurement]
}
