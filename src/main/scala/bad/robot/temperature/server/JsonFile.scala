package bad.robot.temperature.server

import cats.syntax.either._
import bad.robot.temperature.{Error, FileError, FileOps, Files}

import scala.io.Source

object JsonFile {

  val filename = "temperature.json"
  val file = Files.path / filename
  

  def exists = file.exists()

  def load: Either[Error, String] = {
    Either.catchNonFatal(Source.fromFile(file).getLines().mkString(sys.props("line.separator"))).left.map(FileError(_))
  }

}
