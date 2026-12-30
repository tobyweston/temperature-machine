package bad.robot.temperature.server

import java.time.Clock

import bad.robot.temperature.JsonToCsv
import bad.robot.temperature.rrd.Host
import cats.effect.{IO, Resource}
import cats.syntax.all._
import org.http4s.HttpRoutes
import org.http4s.server.Server
import org.http4s.server.middleware.{CORS, GZip}

object HttpServer {
  def apply(port: Int, monitored: List[Host]): HttpServer = {
    new HttpServer(port, monitored)
  }
}

class HttpServer(port: Int, monitored: List[Host]) {

  private[server] def build(temperatures: AllTemperatures, connections: Connections): Resource[IO, Server] = {
    Http.server(port) { webSockets =>
      GZip(
        CORS.policy.withAllowOriginAll(
          TemperatureEndpoint.live(webSockets) <+>
            services(temperatures, connections)
        )
      ).orNotFound
    }
  }

  private def services(temperatures: AllTemperatures, connections: Connections): HttpRoutes[IO] = {
    TemperatureEndpoint(temperatures, connections) <+>
      ConnectionsEndpoint(connections)(Clock.systemDefaultZone) <+>
      LogEndpoint() <+>
      ExportEndpoint(JsonFile.load, JsonToCsv.DefaultTimeFormatter) <+>
      VersionEndpoint() <+>
      StaticFiles() <+>
      StaticResources()
  }
}
