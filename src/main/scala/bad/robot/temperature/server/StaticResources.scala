package bad.robot.temperature.server

import cats.data.Kleisli
import cats.effect.IO
import org.http4s.CacheDirective.{`max-age`, `public`}
import org.http4s.HttpRoutes
import org.http4s.Status.Successful
import org.http4s.headers.`Cache-Control`
import org.http4s.server.staticcontent._

import scala.concurrent.duration._

object StaticResources {

  def apply(): HttpRoutes[IO] = {
    val resources = resourceServiceBuilder[IO]("").toRoutes

    Kleisli(request => {
      val path = request.pathInfo
      val response =
        if (path.isEmpty || path.endsWithSlash)
          resources(request.withPathInfo(path / "index.html"))
        else
          resources(request)

      response.map {
        case Successful(resp) => resp.putHeaders(`Cache-Control`(`public`, `max-age`(365.days)))
        case resp             => resp
      }
    })
  }

}
