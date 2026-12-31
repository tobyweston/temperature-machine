package bad.robot.temperature.server

import java.net.{DatagramPacket, DatagramSocket, InetAddress, InetSocketAddress, Socket => _}

import bad.robot.temperature.Error
import bad.robot.temperature.server.DiscoveryServer.{Quit, ServerAddressRequestMessage, ServerAddressResponseMessage, UnknownRequestResponseMessage}
import bad.robot.temperature.server.Socket._
import org.specs2.mutable.Specification

import scala.concurrent.duration._

class DiscoveryServerTest extends Specification {

  "When the discovery server is started" >> {
    val server = new Thread(new DiscoveryServer())
    server.start()

    "Server will respond with it's address once pinged" >> {
      val response = ask(ServerAddressRequestMessage).map(server => (server.getAddress.getHostAddress, server.payload))
      response must beRight
      response match {
        case Right((ip, message)) if ip == InetAddress.getLocalHost.getHostAddress => message must_== ServerAddressResponseMessage
        case Right((ip, message)) if ip == "127.0.0.1" || ip == "127.0.1.1"        => message must_== ServerAddressResponseMessage
        case Right((ip, _))                                                        => throw new Exception(s"$ip wasn't expected")
        case _                                                                   => throw new Exception("specs2 is a dick")
      }
    }

    "Server response when unknown message is received" >> {
      val response = ask("UNKNOWN_MESSAGE").map(_.payload)
      response must beRight(UnknownRequestResponseMessage)
    }

    step {
      pingServerOn(Quit, new DatagramSocket())
    }
  }

  // keeps asking, as a message sent before the server has started listening is lost
  private def ask(message: String) = {
    val socket = new DatagramSocket()
    def attempt(remaining: Int): Either[Error, DatagramPacket] = {
      pingServerOn(message, socket)
      val response = socket.await(1.second)
      if (response.isRight || remaining == 1) response else attempt(remaining - 1)
    }
    try attempt(30) finally socket.close()
  }

  private def pingServerOn(message: String, socket: DatagramSocket): Unit = {
    val server = new InetSocketAddress(InetAddress.getLocalHost, 8888)
    val data = message.getBytes
    socket.send(new DatagramPacket(data, data.length, server))
  }

}
