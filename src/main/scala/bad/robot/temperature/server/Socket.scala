package bad.robot.temperature.server

import java.net.{DatagramPacket, DatagramSocket, SocketTimeoutException}

import bad.robot.temperature.server.DiscoveryServer._
import cats.syntax.either._
import bad.robot.temperature.{Error, Timeout, UnexpectedError}

import scala.concurrent.duration.Duration

object Socket {

  implicit class SocketOps(socket: DatagramSocket) {
    def await(timeout: Duration = Duration(0, "seconds")): Either[Error, DatagramPacket] = {
      val packet = new DatagramPacket(new Array[Byte](BufferSize), BufferSize)
      socket.setSoTimeout(timeout.toMillis.toInt)
      Either.catchNonFatal {
        socket.receive(packet)
        packet
      }.left.map {
        case _: SocketTimeoutException => Timeout(s"socket timed out after $timeout")
        case e: Throwable              => UnexpectedError(e.getMessage)
      }
    }
  }

}
