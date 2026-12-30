package bad.robot.temperature.server

import java.util.Scanner

import bad.robot.logging.LogFile
import bad.robot.temperature.{Error, FileError, LogMessage, LogParser, _}
import cats.effect._
import cats.implicits._
import org.http4s._
import org.http4s.dsl.io._

import scala.collection.JavaConverters._


object LogEndpoint {
  
  private val toLogMessage: String => Either[Error, LogMessage] = line => LogParser.parseAll(LogParser.log, line).toEither

  private implicit val encoder = jsonEncoder[List[LogMessage]]

  def apply() = HttpService[IO] {

    case GET -> Root / "log" => {
      val messages: Either[Error, List[LogMessage]] = Either.catchNonFatal {
        val scanner = new Scanner(LogFile.file).useDelimiter("\u0000")
        try scanner.asScala.filterNot(_.trim.isEmpty).toList finally scanner.close()
      }.leftMap(FileError(_)).flatMap(_.traverse(toLogMessage))

      messages.toHttpResponse(logs => Ok.apply(logs))
    }
  }

}