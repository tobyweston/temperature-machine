package bad.robot.temperature.client

import java.net.InetAddress

import bad.robot.logging.{error, _}
import bad.robot.temperature.ds18b20.{SensorFile, SensorHealth, SensorPlaces}
import bad.robot.temperature.ds18b20.SensorFile._
import bad.robot.temperature.rrd.Host
import bad.robot.temperature.rrd.RrdFile._
import bad.robot.temperature.task.IOs._
import cats.effect.{ExitCode, IO}
import cats.syntax.all._

object Client {

  private val clientHttpPort = 11900

  private def client(sensors: List[SensorFile]): IO[ExitCode] = HttpClient().use { http =>
    for {
      _        <- info(s"Initialising client '${Host.local.name}' (with ${sensors.size} of a maximum of $MaxSensors sensors)...")
      server   <- IO.blocking(DiscoveryClient.discover)
      _        <- info(s"Server discovered on ${server.getHostAddress}, monitoring temperatures...")
      health    = SensorHealth()
      _        <- record(Host.local, sensors, HttpUpload(server, http), health)
      exitCode <- ClientsLogHttpServer(clientHttpPort, health).use { _ =>
                    info(s"HTTP Server started to serve logs on http://${InetAddress.getLocalHost.getHostAddress}:$clientHttpPort") *> IO.never[ExitCode]
                  }
    } yield exitCode
  }

  def run(args: List[String]): IO[ExitCode] = {
    findSensors.map(SensorPlaces().arrange) match {
      case Right(sensors) => client(sensors)
      case Left(cause)    => error(cause.message).as(ExitCode(1))
    }
  }
}
