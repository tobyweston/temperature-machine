package bad.robot.temperature.server

import java.net.InetAddress

import bad.robot.logging._
import bad.robot.temperature.Error
import bad.robot.temperature.CommandLineError
import bad.robot.temperature.client.{HttpClient, HttpUpload}
import bad.robot.temperature.ds18b20.{SensorFile, SensorHealth, SensorPlaces}
import bad.robot.temperature.ds18b20.SensorFile._
import bad.robot.temperature.rrd.{Host, Rrd}
import bad.robot.temperature.task.IOs._
import bad.robot.temperature.task.TemperatureMachineThreadFactory
import cats.effect.{ExitCode, IO}
import cats.syntax.all._

object Server {

  private def discovery(implicit hosts: List[Host]): IO[Unit] = {
    for {
      _        <- info(s"Starting Discovery Server, listening for ${hosts.map(_.name).mkString("'", "', '", "'")}...")
      listener <- IO(TemperatureMachineThreadFactory("machine-discovery-server").newThread(new DiscoveryServer()).start())
    } yield ()
  }

  private def http(temperatures: AllTemperatures, connections: Connections, health: SensorHealth, onceListening: IO[_])(implicit hosts: List[Host]): IO[ExitCode] = {
    val port = 11900
    HttpServer(port, hosts).build(temperatures, connections, health).use { _ =>
      info(s"HTTP Server started on http://${InetAddress.getLocalHost.getHostAddress}:$port") *> onceListening *> IO.never
    }
  }

  private def server(temperatures: AllTemperatures, connections: Connections, sensors: List[SensorFile])(implicit hosts: List[Host]): IO[ExitCode] = {
    HttpClient().use { client =>
      for {
        _        <- info("Starting temperature-machine (server mode)...")
        _        <- init(hosts)
        _        <- discovery
        _        <- gather(temperatures, Rrd(hosts))
        health    = SensorHealth()
        reading   = record(Host.local, sensors, HttpUpload(InetAddress.getLocalHost, client), health)
        // drawing the charts takes a Pi Zero most of a minute, so leave them until people can see the current temperatures
        exitCode <- http(temperatures, connections, health, reading *> graphing *> exportJson)
      } yield exitCode
    }
  }

  private def extractHosts(args: List[String]): Either[Error, List[Host]] = args match {
    case Nil   => Left(CommandLineError())
    case hosts => Right(hosts.map(host => Host(host)))
  }

  def run(args: List[String]): IO[ExitCode] = {
    val application = for {
      hosts        <- extractHosts(args)
      sensors      <- findSensors.map(SensorPlaces().arrange)
      temperatures  = AllTemperatures()
      connections   = Connections()
    } yield server(temperatures, connections, sensors)(hosts)

    application match {
      case Right(ok)    => ok
      case Left(cause) => error(cause.message).as(ExitCode(1))
    }
  }
}
