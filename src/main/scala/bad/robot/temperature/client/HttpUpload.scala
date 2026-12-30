package bad.robot.temperature.client

import java.net.{InetAddress, NetworkInterface}

import bad.robot.temperature.IpAddress._
import bad.robot.temperature._
import cats.effect.IO
import cats.effect.unsafe.implicits.global
import cats.syntax.all._
import org.http4s.Uri.{Authority, Host, Path, Scheme}
import org.http4s.client.{Client => Http4sClient}
import org.http4s.{Header, Method, Request, Uri}
import org.typelevel.ci._

import scala.jdk.CollectionConverters._

case class HttpUpload(address: InetAddress, client: Http4sClient[IO]) extends TemperatureWriter {

  def write(measurement: Measurement): Either[Error, Unit] = {
    val uri = Uri(
      scheme = Some(Scheme.http),
      authority = Some(Authority(host = Host.unsafeFromString(address.getHostAddress), port = Some(11900))),
      path = Path.unsafeFromString("/temperature")
    )

    val forwardedFor = currentIpAddress.map(_.fold("unknown")(_.getHostAddress)).mkString_(", ")

    val request = Request[IO](Method.PUT, uri)
      .withEntity(measurement)(jsonEncoder[Measurement])
      .putHeaders(Header.Raw(ci"X-Forwarded-For", forwardedFor))

    val fetch: IO[Either[Error, Unit]] = client.run(request).use { response =>
      if (response.status.isSuccess) IO.pure(Right(()))
      else response.bodyText.compile.string.attempt.map(body =>
        Left(UnexpectedError(s"Failed to PUT temperature data to ${uri.renderString}, response was ${response.status}: $body"))
      )
    }

    fetch.handleError(t =>
      Left(UnexpectedError(s"Failed attempting to connect to $address to send $measurement\n\nError was: $t"))
    ).unsafeRunSync()
  }

}

object HttpUpload {

  val allNetworkInterfaces: List[NetworkInterface] = {
    NetworkInterface.getNetworkInterfaces
      .asScala
      .toList
      .filter(_.isUp)
      .filterNot(_.isLoopback)
  }

}