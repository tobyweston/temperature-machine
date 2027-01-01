package bad.robot.temperature.ds18b20

import java.io.File
import java.nio.file.StandardCopyOption.REPLACE_EXISTING
import java.nio.file.{Files => NioFiles}

import bad.robot.logging.Log
import bad.robot.temperature._
import bad.robot.temperature.rrd.RrdFile.MaxSensors
import cats.syntax.either._

import scala.jdk.CollectionConverters._

object SensorPlaces {

  private val Instructions = List(
    "# Each sensor's place. Its history is stored by place, so changing the order mixes up the sensors' histories.",
    "# To replace a sensor and carry on its history, put the new sensor's name in place of the old one and restart."
  )

  def apply(): SensorPlaces = SensorPlaces(Files.path / "sensors.txt")

  private def nameOf(sensor: SensorFile): String = sensor.getParentFile.getName

}

/**
  * Remembers the order of the sensors. Temperatures are stored by position and the system can list sensors in any order.
  * For example, 32-bit and 64-bit versions of Raspberry Pi OS list the same sensors differently.
  *
  * The first time, it keeps the order they're listed in rather than sorting them, as there may be history in that order.
  */
case class SensorPlaces(file: File) {
  import SensorPlaces._

  /** Includes any missing sensors, as leaving one out would record the next sensor's temperatures as its own. */
  def arrange(found: List[SensorFile]): List[SensorFile] = found match {
    case Nil        => Nil
    case first :: _ =>
      val remembered = load()
      val places     = found.map(nameOf).filterNot(remembered.contains).foldLeft(remembered)(add(found.map(nameOf)))
      if (places != remembered) save(places)
      places.map(name => first.getParentFile.getParentFile / name / first.getName)
  }

  private def add(found: List[String])(places: List[String], sensor: String): List[String] = {
    places.indexWhere(!found.contains(_)) match {
      case missing if places.size >= MaxSensors && missing >= 0 => places.updated(missing, sensor)
      case _                                                    => places :+ sensor
    }
  }

  private def load(): List[String] = {
    if (!file.exists) Nil
    else Either.catchNonFatal(NioFiles.readAllLines(file.toPath).asScala.toList) match {
      case Right(lines) => lines.map(_.trim).filter(_.startsWith("28-")).distinct
      case Left(error)  => Log.error(s"Unable to read the sensors' places from $file: $error"); Nil
    }
  }

  // written in full before it replaces the old one, as a Pi can lose power at any time
  private def save(places: List[String]): Unit = {
    Either.catchNonFatal {
      val temporary = new File(s"${file.getPath}.part").toPath
      NioFiles.write(temporary, (Instructions ++ places).asJava)
      NioFiles.move(temporary, file.toPath, REPLACE_EXISTING)
    }.leftMap(error => Log.error(s"Unable to save the sensors' places to $file: $error"))
    ()
  }

}
