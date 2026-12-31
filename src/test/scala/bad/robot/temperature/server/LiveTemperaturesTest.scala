package bad.robot.temperature.server

import java.net.http.{HttpClient, WebSocket}
import java.net.{ServerSocket, URI}
import java.util.concurrent.CompletionStage
import java.util.concurrent.atomic.{AtomicInteger, AtomicReference}

import cats.effect.IO
import cats.effect.unsafe.implicits.global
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

  private def freePort(): Int = {
    val socket = new ServerSocket(0)
    try socket.getLocalPort finally socket.close()
  }
}
