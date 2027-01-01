package bad.robot.temperature.task

import java.util.concurrent.atomic.AtomicInteger

import bad.robot.temperature.ds18b20.SensorFile
import bad.robot.temperature.{Error, FailedToFindFile}
import cats.effect.unsafe.implicits.global
import cats.effect.{Deferred, IO}
import org.specs2.mutable.Specification

import scala.concurrent.duration._

class RecordWhenFoundTest extends Specification {

  private val sensors = List(new SensorFile("28-a/w1_slave"))
  private val missing: Either[Error, List[SensorFile]] = Left(FailedToFindFile("/devices"))

  "Records straight away when there are sensors" >> {
    val recorded = for {
      result <- IO.ref(List[SensorFile]())
      _      <- IOs.recordWhenFound(Right(sensors), 1.hour)(result.set)
      now    <- result.get
    } yield now

    recorded.unsafeRunSync() must_== sensors
  }

  "Without any, carries on and records once one appears" >> {
    val looks = new AtomicInteger()
    def find = if (looks.incrementAndGet() < 4) missing else Right(sensors)

    val recorded = for {
      result <- Deferred[IO, List[SensorFile]]
      _      <- IOs.recordWhenFound(find, 10.millis)(result.complete).timeout(5.seconds)
      later  <- result.get.timeout(5.seconds)
    } yield later

    recorded.unsafeRunSync() must_== sensors
    looks.get must_== 4
  }

  "Doesn't wait for a sensor that never appears" >> {
    IOs.recordWhenFound(missing, 1.hour)(_ => IO.raiseError(new Exception("nothing to record"))).timeout(5.seconds).unsafeRunSync() must_== (())
  }

}
