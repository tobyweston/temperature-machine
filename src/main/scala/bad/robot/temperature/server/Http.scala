package bad.robot.temperature.server

import cats.effect.{IO, Resource}
import com.comcast.ip4s._
import org.http4s.HttpApp
import org.http4s.ember.server.EmberServerBuilder
import org.http4s.server.Server
import org.http4s.server.websocket.WebSocketBuilder2

import scala.concurrent.duration._

object Http {

  def server(port: Int, idleTimeout: Duration = 60.seconds)(app: WebSocketBuilder2[IO] => HttpApp[IO]): Resource[IO, Server] = {
    EmberServerBuilder.default[IO]
      .withHost(ipv4"0.0.0.0")
      .withPort(Port.fromInt(port).getOrElse(throw new IllegalArgumentException(s"invalid port $port")))
      .withHttpWebSocketApp(app)
      .withShutdownTimeout(1.second)
      .withIdleTimeout(idleTimeout)
      .build
  }

}
