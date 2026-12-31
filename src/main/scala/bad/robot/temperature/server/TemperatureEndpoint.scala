package bad.robot.temperature.server

import java.time.Clock

import bad.robot.logging.Log
import bad.robot.temperature.rrd.Host
import bad.robot.temperature.{jsonEncoder, _}
import cats.effect.IO
import cats.syntax.all._
import fs2.{Pipe, Stream}
import io.circe._
import org.http4s.{EntityDecoder, EntityEncoder, HttpRoutes}
import org.http4s.dsl.io._
import org.http4s.server.websocket.WebSocketBuilder2
import org.http4s.websocket.WebSocketFrame
import org.http4s.websocket.WebSocketFrame.Text
import org.typelevel.ci._

import scala.concurrent.duration._

object TemperatureEndpoint {

  private implicit val encoder: EntityEncoder[IO, Json] = jsonEncoder[Json]
  private implicit val decoder: EntityDecoder[IO, Measurement] = jsonDecoder[Measurement]

  implicit def jsonMapEncoder: Encoder[Map[Host, Measurement]] = new Encoder[Map[Host, Measurement]] {
    def apply(measurements: Map[Host, Measurement]): Json = Json.obj(
      ("measurements", Encoder[List[Measurement]].apply(measurements.values.toList.sortBy(_.host.name)))
    )
  }

  private val latestTemperatures = CurrentTemperatures(Clock.systemDefaultZone)
  
  private val sink: Pipe[IO, WebSocketFrame, Unit] = _.evalMap {
    case Text(fromClient, _) => IO(Log.debug(s"Client sent ws data: $fromClient"))
    case frame               => IO(Log.debug(s"Unknown type sent from ws client: $frame"))
  }

  private def everySecond(json: => Json): Stream[IO, WebSocketFrame] = {
    Stream.awakeEvery[IO](1.second).map(_ => Text(json.spaces2ps))
  }

  def live(webSockets: WebSocketBuilder2[IO], heartbeat: FiniteDuration = 20.seconds) = {
    // the web page only listens, so without this the server thinks it's gone and hangs up after a minute
    val connection = webSockets.withHeartbeat(heartbeat)

    HttpRoutes.of[IO] {
      case GET -> Root / "temperatures" / "live" / "average" => {
        connection.build(everySecond(encode(latestTemperatures.average)), sink)
      }

      case GET -> Root / "temperatures" / "live" => {
        connection.build(everySecond(encode(latestTemperatures.all)), sink)
      }
    }
  }

  def apply(allTemperatures: AllTemperatures, connections: Connections) = HttpRoutes.of[IO] {

    case GET -> Root / "temperatures" / "average" => {
      Ok(encode(latestTemperatures.average))
    }

    case GET -> Root / "temperatures" => {
      Ok(encode(latestTemperatures.all))
    }

    case DELETE -> Root / "temperatures" => {
      IO(latestTemperatures.clear()) *> NoContent()
    }

    case request @ PUT -> Root / "temperature" => {
      request.decode[Measurement](measurement => {
        val forwardedFor = request.headers.get(ci"X-Forwarded-For").map(_.head.value)
        val result = connections.update(measurement.host, forwardedFor)
        result.toHttpResponse(_ => {
          latestTemperatures.updateWith(measurement)
          allTemperatures.put(measurement)
          NoContent()
        })
      })
    }
  }

}
