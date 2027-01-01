package bad.robot.temperature.ds18b20

import java.time.{Duration, Instant}

import bad.robot.temperature._
import org.specs2.mutable.Specification

class SensorHealthTest extends Specification {

  private def clock = new MovableClock(Instant.parse("2027-01-01T12:30:00Z"))

  "A sensor that's never been read is still reported" >> {
    val health = SensorHealth(clock)
    health.watch("28-a")
    health.report must_== List(SensorReport("28-a", None, None, List.fill(24)(Reads(0, 0))))
  }

  "Counts reads by the hour, with the latest hour last" >> {
    val time = clock
    val health = SensorHealth(time)
    health.succeeded("28-a")
    health.failed("28-a", CrcFailure())
    time.advance(Duration.ofHours(2))
    health.succeeded("28-a")
    time.advance(Duration.ofSeconds(5))

    val report = health.report.head
    report.hours.takeRight(3) must_== List(Reads(2, 1), Reads(0, 0), Reads(1, 0))
    report.lastGood must beSome(5L)
    report.lastFault must beSome("Checksum error")
  }

  "Forgets anything over 24 hours old" >> {
    val time = clock
    val health = SensorHealth(time)
    health.failed("28-a", CrcFailure())
    time.advance(Duration.ofHours(24))
    health.report.head.hours.map(_.total).sum must_== 0
    health.succeeded("28-a")
    health.report.head.hours.map(_.total).sum must_== 1
  }

  "Copes with the clock being put back" >> {
    val time = clock
    val health = SensorHealth(time)
    health.succeeded("28-a")
    time.advance(Duration.ofHours(-5))
    health.report.head.lastGood must beSome(0L)
    health.succeeded("28-a")
    health.report.head.hours.last must_== Reads(1, 0)
  }
}
