package bad.robot.temperature.server

import java.util.Scanner

import bad.robot.logging.LogFile
import bad.robot.temperature.{Error, FileError, LogMessage, LogParser, _}
import cats.effect.IO
import cats.syntax.all._
import org.http4s._
import org.http4s.dsl.io._

import scala.jdk.CollectionConverters._
import scala.util.Using

object LogEndpoint {
  
  private val toLogMessage: String => Either[Error, LogMessage] = line => LogParser.parseAll(LogParser.log, line).toEither

  private implicit val encoder: EntityEncoder[IO, List[LogMessage]] = jsonEncoder[List[LogMessage]]

  def apply() = HttpRoutes.of[IO] {
    case GET -> Root / "log" => {
      val messages: Either[Error, List[LogMessage]] = Using(new Scanner(LogFile.file).useDelimiter("\u0000")) { scanner =>
        scanner.asScala.filterNot(_.trim.isEmpty).toList
      }.toEither.leftMap(FileError(_)).flatMap(_.traverse(toLogMessage))

      messages.toHttpResponse(logs => Ok(logs))
    }
  }

}
