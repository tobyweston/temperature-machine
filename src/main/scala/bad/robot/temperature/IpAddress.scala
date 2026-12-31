package bad.robot.temperature

import java.net.{InetAddress, NetworkInterface}

import bad.robot.temperature.client.HttpUpload.allNetworkInterfaces
import cats.data.NonEmptyList
import io.circe.{Decoder, Encoder}
import io.circe.generic.semiauto._
import scala.jdk.CollectionConverters._

object IpAddress {
  val regex = """^(([0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])\.){3}([0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])$""".r

  val isIpAddress: (String) => Boolean = address => regex.findFirstMatchIn(address).isDefined

  implicit val encoder: Encoder[IpAddress] = deriveEncoder[IpAddress]
  implicit val decoder: Decoder[IpAddress] = deriveDecoder[IpAddress]

  // looked up each time, as the network may not be up when we start, and the address can change
  def currentIpAddress: NonEmptyList[Option[InetAddress]] = addressesOf(allNetworkInterfaces)

  def addressesOf(interfaces: List[NetworkInterface]): NonEmptyList[Option[InetAddress]] = {
    val addresses = for {
      interface <- interfaces
      address   <- interface.getInetAddresses.asScala
      ip        <- if (isIpAddress(address.getHostAddress)) Some(address) else None
    } yield Some(ip)

    NonEmptyList.fromList(addresses).getOrElse(NonEmptyList.one(None))
  }
  
}

case class IpAddress(value: String)