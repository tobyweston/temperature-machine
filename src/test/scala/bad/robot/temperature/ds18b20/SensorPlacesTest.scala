package bad.robot.temperature.ds18b20

import java.io.File
import java.nio.file.Files

import bad.robot.temperature.FileOps
import org.specs2.mutable.Specification

import scala.jdk.CollectionConverters._

class SensorPlacesTest extends Specification {

  "The first time, keeps the order the system lists sensors in, as any history is already in that order" >> {
    val places = SensorPlaces(temporaryFile)
    namesOf(places.arrange(sensors("28-b", "28-a"))) must_== List("28-b", "28-a")
  }

  "Keeps each sensor's place when the system lists them differently" >> {
    val file = temporaryFile
    SensorPlaces(file).arrange(sensors("28-b", "28-a"))
    namesOf(SensorPlaces(file).arrange(sensors("28-a", "28-b"))) must_== List("28-b", "28-a")
  }

  "A new sensor goes at the end" >> {
    val file = temporaryFile
    SensorPlaces(file).arrange(sensors("28-b", "28-c"))
    namesOf(SensorPlaces(file).arrange(sensors("28-a", "28-b", "28-c"))) must_== List("28-b", "28-c", "28-a")
    namesOf(SensorPlaces(file).arrange(sensors("28-c", "28-a", "28-b"))) must_== List("28-b", "28-c", "28-a")
  }

  "A missing sensor keeps its place, so the others keep theirs" >> {
    val file = temporaryFile
    SensorPlaces(file).arrange(sensors("28-b", "28-a"))
    SensorPlaces(file).arrange(sensors("28-a")) must_== sensors("28-b", "28-a")
  }

  "With no places left, a new sensor takes a missing one's" >> {
    val file = temporaryFile
    SensorPlaces(file).arrange(sensors("28-1", "28-2", "28-3", "28-4", "28-5"))
    namesOf(SensorPlaces(file).arrange(sensors("28-1", "28-3", "28-4", "28-5", "28-6"))) must_== List("28-1", "28-6", "28-3", "28-4", "28-5")
  }

  "Places can be edited by hand" >> {
    val file = temporaryFile
    Files.write(file.toPath, List("# a comment", "", " 28-c ", "28-a", "28-a", "nonsense").asJava)
    namesOf(SensorPlaces(file).arrange(sensors("28-a", "28-c"))) must_== List("28-c", "28-a")
  }

  "Still finds the sensors when their places can't be saved or read" >> {
    val folder = Files.createTempDirectory("sensor-places").toFile
    namesOf(SensorPlaces(folder).arrange(sensors("28-b", "28-a"))) must_== List("28-b", "28-a")
  }

  "No sensors, nothing to arrange or save" >> {
    val file = temporaryFile
    SensorPlaces(file).arrange(List()) must_== List()
    file.exists must beFalse
  }

  private def temporaryFile: File = Files.createTempDirectory("sensor-places").toFile / "sensors.txt"

  private def sensors(names: String*): List[SensorFile] = names.toList.map(name => new File("/devices") / name / "w1_slave")

  private def namesOf(sensors: List[SensorFile]): List[String] = sensors.map(_.getParentFile.getName)

}
