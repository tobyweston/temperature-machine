package bad.robot.temperature.server

import bad.robot.temperature.Files
import cats.data.{Kleisli, OptionT}
import cats.effect._
import org.http4s._

object StaticFiles {

  def apply(): HttpService[IO] = Kleisli.apply(request => {
    val base = Files.path.toPath.toAbsolutePath.normalize
    val target = base.resolve(request.uri.path.dropWhile(_ == '/')).normalize

    // only ever serve files from within the temperature-machine folder
    if (target.startsWith(base) && target != base)
      StaticFile.fromString[IO](target.toString, Some(request))
    else
      OptionT.none[IO, Response[IO]]
  })

}
