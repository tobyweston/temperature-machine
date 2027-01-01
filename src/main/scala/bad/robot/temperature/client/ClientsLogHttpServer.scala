package bad.robot.temperature.client

import bad.robot.temperature.ds18b20.SensorHealth
import bad.robot.temperature.server.{Http, LogEndpoint, MachineEndpoint, VersionEndpoint}
import cats.effect.{IO, Resource}
import cats.syntax.all._
import org.http4s.server.Server
import org.http4s.server.middleware.{CORS, GZip}

object ClientsLogHttpServer {
  def apply(port: Int, health: SensorHealth): Resource[IO, Server] = Http.server(port) { _ =>
    GZip(
      CORS.policy.withAllowOriginAll(
        LogEndpoint() <+>
          VersionEndpoint() <+>
          MachineEndpoint("client", health)
      )
    ).orNotFound
  }
}
