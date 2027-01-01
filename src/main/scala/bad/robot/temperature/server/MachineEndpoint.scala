package bad.robot.temperature.server

import bad.robot.temperature._
import bad.robot.temperature.ds18b20.SensorHealth
import cats.effect.IO
import io.circe.Json
import org.http4s.HttpRoutes
import org.http4s.dsl.io._

object MachineEndpoint {

  def apply(mode: String, health: SensorHealth, machine: => Machine = Machine.read()) = HttpRoutes.of[IO] {
    case GET -> Root / "machine" => {
      IO.blocking(Json.obj(
        ("version", Json.fromString(BuildInfo.version)),
        ("latestSha", Json.fromString(BuildInfo.latestSha)),
        ("mode", Json.fromString(mode)),
        ("machine", encode(machine)),
        ("sensors", encode(health.report))
      )).flatMap(Ok(_)(implicitly, jsonEncoder[Json]))
    }
  }

}
