package bad.robot.temperature.ds18b20

import java.io.File
import java.nio.file.Files
import java.time.{Duration, Instant}

import bad.robot.temperature.rrd.Host
import bad.robot.temperature._
import org.specs2.mutable.Specification


class SensorReaderTest extends Specification {

  "Valid sensor file" >> {
    val file = List(new File("src/test/resources/examples/28-000005e2fdc2/w1_slave"))
    SensorReader(Host("A"), file).read must beRight
  }


  "No sensor files found should be an error" >> {
    val files = List()
    SensorReader(Host("A"), files).read must beLeft.like {
      case e: FailedToFindFile => ok
    }
  }

  "File doesn't exist" >> {
    SensorReader(Host("A"), List(new File("uh oh"))).read must beLeft.like {
      case e: FileError => ok
    }
  }

  "A sensor that can't be read keeps its place, without stopping the others" >> {
    val files = List(
      new File("src/test/resources/examples/28-missing/w1_slave"),
      new File("src/test/resources/examples/28-000005e2fdc2/w1_slave")
    )
    SensorReader(Host("A"), files).read must beRight.like {
      case Measurement(_, _, List(missing, working)) =>
        missing.name must_== "28-missing"
        missing.temperature.celsius.isNaN must beTrue
        working must_== SensorReading("28-000005e2fdc2", Temperature(23.125))
    }
  }

  "Repeats a sensor's last reading for a minute when it stops working" >> {
    val sensor = Files.createTempDirectory("28-").resolve("w1_slave")
    val good = new File("src/test/resources/examples/28-000005e2fdc2/w1_slave")
    Files.copy(good.toPath, sensor)
    val clock = new MovableClock(Instant.parse("2027-01-01T12:00:00Z"))
    val health = SensorHealth(clock)
    val reader = SensorReader(Host("A"), List(sensor.toFile, good), health, clock)
    def first = reader.read.map(_.temperatures.head.temperature.celsius).getOrElse(0.0)

    first must_== 23.125
    Files.delete(sensor)
    clock.advance(Duration.ofSeconds(59))
    first must_== 23.125
    clock.advance(Duration.ofSeconds(2))
    first.isNaN must beTrue
    Files.copy(good.toPath, sensor)
    first must_== 23.125

    health.report.map(_.hours.last) must_== List(Reads(4, 2), Reads(4, 0))
    health.report.head.lastFault must beSome("Not connected")
  }

  "Empty file" >> {
    val file = List(new File("src/test/resources/examples/empty-file.txt"))
    SensorReader(Host("A"), file).read must beLeft.like {
      case e: UnexpectedError => e.message must contain("Problem reading file, is it empty?")
    }
  }

  "Nonsense file (contents would fail to parse)" >> {
    val file = List(new File("src/test/resources/examples/nonsense-file.txt"))
    SensorReader(Host("A"), file).read must beLeft.like {
      case e: UnexpectedError => e.message must contain("Failed to recognise sensor data")
    }
  }

  "More than one error with the sensor files (how does sequenceU work on list with multiple errors)" >> {
    val file = List(
      new File("src/test/resources/examples/empty-file.txt"),
      new File("src/test/resources/examples/nonsense-file.txt")
    )
    SensorReader(Host("A"), file).read must beLeft.like {
      case e => e.message must_== "Problem reading file, is it empty?"
    }
  }

}
