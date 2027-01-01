package bad.robot.temperature.client

import bad.robot.logging.LogFile
import bad.robot.temperature.ds18b20.SensorHealth
import cats.effect.IO
import cats.effect.unsafe.implicits.global
import cats.syntax.all._
import org.http4s.Method.GET
import org.http4s.Status.Ok
import org.http4s.ember.client.EmberClientBuilder
import org.http4s.{Header, Request, Uri}
import org.specs2.mutable.Specification
import org.typelevel.ci._

class ClientsLogHttpServerTest extends Specification {

  // the page comes from the server, so browsers only show it answers from other machines that allow it
  "The server's web page can read a client's log, version and machine info" >> {
    LogFile.file.getParentFile.mkdirs()
    LogFile.file.createNewFile()

    val responses = (ClientsLogHttpServer(0, SensorHealth()), EmberClientBuilder.default[IO].build).tupled.use { case (server, client) =>
      List("/log", "/version", "/machine").traverse { path =>
        val request = Request[IO](GET, Uri.unsafeFromString(s"http://localhost:${server.address.getPort}$path"))
          .putHeaders(Header.Raw(ci"Origin", "http://server:11900"))
        client.run(request).use(response =>
          IO.pure((path, response.status, response.headers.get(ci"Access-Control-Allow-Origin").map(_.head.value)))
        )
      }
    }.unsafeRunSync()

    responses must_== List("/log", "/version", "/machine").map((_, Ok, Some("*")))
  }
}
