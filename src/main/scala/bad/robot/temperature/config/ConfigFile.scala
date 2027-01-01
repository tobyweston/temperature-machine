package bad.robot.temperature.config

import java.io.{File, PrintWriter}

import bad.robot.logging
import bad.robot.logging.info
import bad.robot.temperature.rrd.Host
import bad.robot.temperature.{ConfigurationError, _}
import cats.effect.IO
import cats.implicits._
import com.typesafe.config.{Config, ConfigFactory, ConfigParseOptions}
import scala.jdk.CollectionConverters._

object ConfigFile {

  private val file = Files.path / "temperature-machine.cfg"

  private def exists = file.exists() && file.length() != 0

  
  def initWithUserInput: IO[Boolean] = {
    def ask(question: String, options: List[String]): IO[String] = {
      for {
        _     <- IO(print(s"$question ${options.mkString("[", "/", "]: ")}"))
        input <- IO(scala.io.StdIn.readLine())
        valid <- if (options.contains(input)) IO(input) else ask(question, options)
      } yield valid
    }
    
    def init(config: ConfigFile): IO[Boolean] = {
      for {
        exists  <- IO(ConfigFile.exists)
        _       <- info(s"Creating config file at ${file.getAbsoluteFile}...").unlessA(exists)
        created <- if (exists) IO.pure(false) else store(config).map(_.getOrElse(false))
        _       <- info(s"Config ${file.getAbsoluteFile} already exists, please edit it manually").whenA(exists)
      } yield created
    }
    
    for {
      mode    <- ask("Do you want to run the temperature-machine as a server or client?", List("server", "client"))
      created <- init(BootstrapConfig.configFor(mode))
    } yield created
  }

  private val required = ConfigParseOptions.defaults().setAllowMissing(false)

  def fromFile(file: File): IO[Config] = IO.blocking(ConfigFactory.parseFile(file, required).resolve())

  def fromClasspath(resource: String): IO[Config] = IO.blocking(ConfigFactory.parseResources(resource, required).resolve())

  def loadOrWarn(source: IO[Config] = fromFile(file)): IO[Either[ConfigurationError, ConfigFile]] = {
    for {
      exists  <- IO(ConfigFile.exists)
      _       <- info(s"""The config file ${file.getAbsoluteFile} doesn't exist, run "temperature-machine --init" to create it.""").unlessA(exists)
      config  <- load(source)
    } yield config
  }
  
  private def load(source: IO[Config]): IO[Either[ConfigurationError, ConfigFile]] = {
    source.attempt.map(_.leftMap(error => {
      ConfigurationError(s"There was an error loading config; ${error.getMessage}")
    }).map(readConfigFile))
  }

  // todo maybe use 'hasPath' rather than letting a missing setting throw?
  private val readConfigFile: Config => ConfigFile = config => new ConfigFile {
    def mode: String = config.getString("mode")
    def hosts: List[String] = config.getStringList("hosts").asScala.toList
  }

  private def store(config: ConfigFile): IO[Either[ConfigurationError, Boolean]] = {
    def write: Either[ConfigurationError, Boolean] = {
      if (!ConfigFile.exists) {
        val writer = new PrintWriter(file)
        val written = Either.catchNonFatal(writer.write(Template(config)))
          .leftMap(error => ConfigurationError(s"Failed to create new config file ${file.getAbsolutePath}; ${error.getMessage}"))
          .map(_ => true)
        writer.close()
        written
      } else {
        Right(false)
      }
    }

    for {
      written <- IO(write) 
      _       <- written.fold(cause => logging.error(cause.details), fileWritten => {
                   if (fileWritten) info("New config file created ok")
                   else info("Config file already exists")
                 })
    } yield written
  }

}

trait ConfigFile {
  def mode: String
  def hosts: List[String]
}

object Template {
  def apply(config: ConfigFile): String =
    s"""|
        |# valid values "client" or "server" only
        |mode = "${config.mode}"
        |hosts = ${config.hosts.mkString("[\"", "\", \"", "\"]")}
        |
        |""".stripMargin
}

private object BootstrapConfig {
  def configFor(mode: String) = mode match {
    case "client" => ClientBootstrapConfig()
    case _        => ServerBootstrapConfig()
  }

  case object ServerBootstrapConfig {
    def apply(): ConfigFile = new ConfigFile {
      def mode: String = "server"
      def hosts: List[String] = Set(Host.local.name, "study", "bedroom1", "bedroom2", "bedroom3", "outside", "kitchen", "lounge").toList
    }
  }

  case object ClientBootstrapConfig {
    def apply(): ConfigFile = new ConfigFile {
      def mode: String = "client"
      def hosts: List[String] = Nil
    }
  }
}