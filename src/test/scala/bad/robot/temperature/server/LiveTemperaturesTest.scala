package bad.robot.temperature.server

import java.net.http.{HttpClient, WebSocket}
import java.net.{ServerSocket, URI}
import java.util.concurrent.{CompletableFuture, CompletionStage}
import java.util.concurrent.atomic.{AtomicInteger, AtomicReference}

import bad.robot.temperature._
import bad.robot.temperature.rrd.{Host, Seconds}
import cats.effect.IO
import cats.effect.unsafe.implicits.global
import org.http4s.Method.{DELETE, PUT}
import org.http4s.Request
import org.http4s.implicits._
import org.specs2.mutable.Specification

import scala.concurrent.duration._

class LiveTemperaturesTest extends Specification {

  "Stays connected when the client only listens, as the web page does" >> {
    val port = freePort()
    val messages = new AtomicInteger
    val ended = new AtomicReference[Option[String]](None)

    val listener = new WebSocket.Listener {
      override def onText(socket: WebSocket, data: CharSequence, last: Boolean): CompletionStage[?] = {
        messages.incrementAndGet()
        super.onText(socket, data, last)
      }
      override def onClose(socket: WebSocket, code: Int, reason: String): CompletionStage[?] = {
        ended.set(Some(s"closed with $code"))
        null
      }
      override def onError(socket: WebSocket, error: Throwable): Unit = ended.set(Some(s"failed with $error"))
    }

    Http.server(port, idleTimeout = 2.seconds)(TemperatureEndpoint.live(_, heartbeat = 500.milliseconds).orNotFound).use { _ =>
      for {
        socket <- IO.fromCompletableFuture(IO(HttpClient.newHttpClient().newWebSocketBuilder()
                    .buildAsync(URI.create(s"ws://localhost:$port/temperatures/live"), listener)))
        _      <- IO.sleep(5.seconds)
        _      <- IO(socket.abort())
      } yield ()
    }.unsafeRunSync()

    ended.get must_== None
    messages.get must be_>=(4)
  }

  "Sends every sensor's temperature, not just the average" >> {
    val port = freePort()
    val received = new CompletableFuture[String]
    val listener = new WebSocket.Listener {
      private val message = new StringBuilder
      override def onText(socket: WebSocket, data: CharSequence, last: Boolean): CompletionStage[?] = {
        message.append(data)
        if (last) received.complete(message.toString)
        super.onText(socket, data, last)
      }
    }
    val measurement = Measurement(Host("live"), Seconds.now(), List(SensorReading("28-1", Temperature(20.5)), SensorReading("28-2", Temperature(Double.NaN))))
    val endpoint = TemperatureEndpoint(AllTemperatures(), Connections()).orNotFound
    def clear = endpoint.run(Request[IO](DELETE, uri"/temperatures"))

    val message = Http.server(port)(TemperatureEndpoint.live(_).orNotFound).use { _ =>
      for {
        _      <- clear
        _      <- endpoint.run(Request[IO](PUT, uri"/temperature").withEntity(measurement)(jsonEncoder[Measurement]))
        socket <- IO.fromCompletableFuture(IO(HttpClient.newHttpClient().newWebSocketBuilder()
                    .buildAsync(URI.create(s"ws://localhost:$port/temperatures/live"), listener)))
        text   <- IO.fromCompletableFuture(IO(received)).timeout(20.seconds)
        _      <- IO(socket.abort())
        _      <- clear
      } yield text
    }.unsafeRunSync()

    io.circe.parser.parse(message) must_== Right(encode(Map("measurements" -> List(measurement))))
  }

  private def freePort(): Int = {
    val socket = new ServerSocket(0)
    try socket.getLocalPort finally socket.close()
  }
}
