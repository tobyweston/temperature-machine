package bad.robot.temperature

import java.io.File
import java.lang.management.ManagementFactory

import bad.robot.temperature.AutoClosing._
import io.circe.Encoder
import io.circe.generic.semiauto._

import scala.io.Source
import scala.util.Try

object Used {
  implicit val encoder: Encoder[Used] = deriveEncoder[Used]
}

/** In bytes */
case class Used(used: Long, total: Long)

object Machine {

  implicit val encoder: Encoder[Machine] = deriveEncoder[Machine]

  /**
    * What this machine is and how it's doing. Linux keeps all this in files, so it's cheap to read. Anything that isn't there
    * (when you're developing on a Mac, for example) is left out.
    */
  def read(root: File = new File("/"), home: File = new File(sys.props("user.home"))): Machine = {
    def text(path: String): Option[String] =
      Try(closingAfterUse(Source.fromFile(root / path, "UTF-8"))(_.mkString)).toOption.map(_.filterNot(_ == '\u0000').trim).filter(_.nonEmpty)

    def numbers(path: String): Option[List[Double]] =
      text(path).map(_.split("\\s+").toList.flatMap(_.toDoubleOption)).filter(_.nonEmpty)

    val runtime = Runtime.getRuntime

    Machine(
      os             = text("etc/os-release").flatMap(prettyName).getOrElse(s"${sys.props("os.name")} ${sys.props("os.version")}"),
      kernel         = sys.props("os.version"),
      architecture   = sys.props("os.arch"),
      model          = text("proc/device-tree/model"),
      cores          = runtime.availableProcessors,
      uptime         = numbers("proc/uptime").map(_.head.toLong),
      load           = numbers("proc/loadavg").map(_.take(3)).filter(_.size == 3),
      cpuTemperature = numbers("sys/class/thermal/thermal_zone0/temp").map(_.head / 1000),
      memory         = text("proc/meminfo").flatMap(memory),
      disk           = Some(Used(home.getTotalSpace - home.getUsableSpace, home.getTotalSpace)).filter(_.total > 0),
      java           = JavaProcess(
        version = sys.props("java.version"),
        uptime  = ManagementFactory.getRuntimeMXBean.getUptime / 1000,
        memory  = Used(runtime.totalMemory - runtime.freeMemory, runtime.maxMemory)
      )
    )
  }

  private def prettyName(release: String): Option[String] =
    """(?m)^PRETTY_NAME="?([^"\n]*)"?""".r.findFirstMatchIn(release).map(_.group(1)).filter(_.nonEmpty)

  private def memory(info: String): Option[Used] = {
    def bytes(name: String) = s"(?m)^$name:\\s+(\\d+) kB".r.findFirstMatchIn(info).map(_.group(1).toLong * 1024)
    for {
      total     <- bytes("MemTotal")
      available <- bytes("MemAvailable")
    } yield Used(total - available, total)
  }

}

/**
  * @param uptime         in seconds
  * @param load           averages over 1, 5 and 15 minutes
  * @param cpuTemperature in °C
  */
case class Machine(
  os: String,
  kernel: String,
  architecture: String,
  model: Option[String],
  cores: Int,
  uptime: Option[Long],
  load: Option[List[Double]],
  cpuTemperature: Option[Double],
  memory: Option[Used],
  disk: Option[Used],
  java: JavaProcess
)

object JavaProcess {
  implicit val encoder: Encoder[JavaProcess] = deriveEncoder[JavaProcess]
}

/** @param uptime in seconds, so how long temperature-machine has been running */
case class JavaProcess(version: String, uptime: Long, memory: Used)
