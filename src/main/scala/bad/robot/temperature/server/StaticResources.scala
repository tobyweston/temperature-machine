package bad.robot.temperature.server

import cats.data.Kleisli
import cats.effect.IO
import org.http4s.CacheDirective.{`max-age`, `no-store`, `public`}
import org.http4s.{HttpRoutes, MediaType}
import org.http4s.Status.Successful
import org.http4s.headers.{`Cache-Control`, `Content-Type`}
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
        // the page names the scripts and styles to load, so an old copy would hide an upgrade. They get new names instead
        case Successful(resp) if resp.headers.get[`Content-Type`].exists(_.mediaType == MediaType.text.html) =>
          resp.putHeaders(`Cache-Control`(`no-store`))
        case Successful(resp) => resp.putHeaders(`Cache-Control`(`public`, `max-age`(365.days)))
        case resp             => resp
      }
    })
  }

}
