package bad.robot.temperature.server

import cats.effect.IO
import cats.effect.unsafe.implicits.global
import org.http4s.Method.GET
import org.http4s.Status.Ok
import org.http4s._
import org.http4s.headers.`Cache-Control`
import org.specs2.mutable.Specification

class StaticResourcesTest extends Specification {

  private val resources = StaticResources().orNotFound

  private def get(path: String): Response[IO] = resources.run(Request[IO](GET, Uri.unsafeFromString(path))).unsafeRunSync()

  private def caching(response: Response[IO]) = response.headers.get[`Cache-Control`].map(_.values.toList.map(_.toString))

  "The page itself is fetched every time, so an upgrade shows up straight away" >> {
    List("/", "/index.html").map(get).map(response => (response.status, caching(response))) must contain(
      (Ok, Some(List("no-store"))): (Status, Option[List[String]])
    ).forall
  }

  "Everything else is kept for a year, as new versions have new names" >> {
    val response = get("/log4j2.properties")
    response.status must_== Ok
    caching(response) must_== Some(List("public", "max-age=31536000"))
  }

}
