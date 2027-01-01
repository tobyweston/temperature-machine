package bad.robot.temperature

import bad.robot.logging._
import bad.robot.temperature.CommandLineHelp._
import bad.robot.temperature.client.Client
import bad.robot.temperature.config.ConfigFile
import bad.robot.temperature.server.Server
import cats.effect.{ExitCode, IO, IOApp}
import cats.syntax.all._

object Main extends IOApp {

  override def run(args: List[String]): IO[ExitCode] = {
    args match {
      case option :: Nil if List("-v", "--version").contains(option) => printVersion
      case option :: Nil if List("-h", "--help").contains(option)    => printUsage
      case option :: Nil if List("-i", "--init").contains(option)    => exitAfterInit(ConfigFile.initWithUserInput)
      case Nil                                                       => startupBasedOnConfigFile
      case options                                                   => IO(print(s"Invalid option: ${options.mkString(" ")}")) *> printUsage.as(ExitCode.Error)
    }
  }

  private def startupBasedOnConfigFile: IO[ExitCode] = {
    def start(config: ConfigFile): IO[ExitCode] = {
      config.mode match {
        case "client" => Client.run(Nil)
        case "server" => Server.run(config.hosts)
        case mode     => printConfigError(mode)
      }
    }

    ConfigFile.loadOrWarn().flatMap(_.fold(printErrorAndExit, start))
  }
}

object CommandLineHelp {

  val printErrorAndExit: ConfigurationError => IO[ExitCode] = cause => failAfter(error(cause.message))

  def printVersion = exitAfter(IO(println(s"${BuildInfo.name} ${BuildInfo.version} (${BuildInfo.latestSha})")))

  def printUsage = exitAfter(IO(println(
    """
      |Usage: temperature-machine [options]
      |
      |-v, --version        display the current version
      |-h, --help           this page, try 'man temperature-machine' or http://temperature-machine.com for more help
      |-i, --init           create the default config file. Once the config file exists, modify it as 
      |                     required then run again with no options to start the temperature machine
      |
      |Run with no options to start the temperature-machine
      |
    """.stripMargin)))

  def printConfigError(mode: String) = failAfter(error(
    s"""Error in configuration file, 'mode' was set to "$mode" but only "client" or "server" are allowed"""
  ))

  /** Fails if there's already a config file, as it's left as it was */
  def exitAfterInit(created: IO[Boolean]): IO[ExitCode] = created.map(if (_) ExitCode.Success else ExitCode.Error)

  def exitAfter[A](io: IO[A]): IO[ExitCode] = io.as(ExitCode.Success)

  def failAfter[A](io: IO[A]): IO[ExitCode] = io.as(ExitCode.Error)
}
