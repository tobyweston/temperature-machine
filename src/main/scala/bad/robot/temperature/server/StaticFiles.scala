package bad.robot.temperature.server

import bad.robot.temperature.Files
import cats.data.{Kleisli, OptionT}
import cats.effect.IO
import fs2.io.file.Path
import org.http4s._

object StaticFiles {

  def apply(): HttpRoutes[IO] = Kleisli(request => {
    val base = Files.path.toPath.toAbsolutePath.normalize
    val requested = request.pathInfo.segments.map(_.decoded()).mkString("/")
    val target = base.resolve(requested).normalize

    // only ever serve files from within the temperature-machine folder
    if (target.startsWith(base) && target != base)
      StaticFile.fromPath[IO](Path.fromNioPath(target), Some(request))
    else
      OptionT.none[IO, Response[IO]]
  })

}
