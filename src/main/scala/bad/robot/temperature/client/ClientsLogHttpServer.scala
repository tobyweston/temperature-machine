package bad.robot.temperature.client

import bad.robot.temperature.server.{Http, LogEndpoint, VersionEndpoint}
import cats.effect.{IO, Resource}
import cats.syntax.all._
import org.http4s.server.Server
import org.http4s.server.middleware.{CORS, GZip}

object ClientsLogHttpServer {
  def apply(port: Int): Resource[IO, Server] = Http.server(port) { _ =>
    GZip(
      CORS.policy.withAllowOriginAll(
        LogEndpoint() <+>
          VersionEndpoint()
      )
    ).orNotFound
  }
}
