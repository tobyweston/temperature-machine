package bad.robot.temperature.server

import bad.robot.temperature._
import bad.robot.temperature.ds18b20.SensorHealth
import cats.effect.IO
import cats.effect.unsafe.implicits.global
import io.circe.Json
import org.http4s.Method.GET
import org.http4s.implicits._
import org.http4s.{EntityDecoder, Request, Status}
import org.specs2.mutable.Specification

class MachineEndpointTest extends Specification {

  private implicit val decoder: EntityDecoder[IO, Json] = jsonDecoder[Json]

  "Reports on the machine and its sensors" >> {
    val health = SensorHealth()
    health.succeeded("28-a")
    health.failed("28-a", CrcFailure())

    val response = MachineEndpoint("client", health).orNotFound.run(Request[IO](GET, uri"/machine")).unsafeRunSync()
    response.status must_== Status.Ok

    val json = response.as[Json].unsafeRunSync().hcursor
    json.get[String]("mode") must beRight("client")
    json.get[String]("version") must beRight(BuildInfo.version)
    json.downField("machine").get[Int]("cores") must beRight(be_>(0))
    json.downField("machine").downField("java").downField("memory").get[Long]("total") must beRight(be_>(0L))

    val sensor = json.downField("sensors").downArray
    sensor.get[String]("name") must beRight("28-a")
    sensor.get[String]("lastFault") must beRight("Checksum error")
    sensor.downField("hours").downN(23).get[Long]("failed") must beRight(be_>=(0L))
  }
}
