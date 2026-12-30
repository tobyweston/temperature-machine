package bad.robot.temperature.config

import cats.effect.unsafe.implicits.global
import java.io.File

import bad.robot.temperature.ConfigurationError
import bad.robot.temperature.config.ConfigFile.{fromClasspath, fromFile, loadOrWarn}
import com.typesafe.config.ConfigException
import org.specs2.mutable.Specification

class ConfigFileTest extends Specification {

  "Can be loaded" >> {
    loadOrWarn(fromClasspath("example.cfg")).unsafeRunSync() must beRight
  }
  
  "Retrieve empty list for hosts" >> {
    loadOrWarn(fromClasspath("example-empty.cfg")).unsafeRunSync() must beRight.like { case config => {
      config.mode must_== "client"
      config.hosts must throwA[ConfigException.Missing]
    }}
  }
  
  "Retrieve no mode" >> {
    val config = loadOrWarn(fromClasspath("bad-example-missing-fields.cfg")).unsafeRunSync()
    config must beRight.like { case config => {
      config.mode must throwA[ConfigException.Missing]
      config.hosts must_== List("one", "two")
    }}
  }

  "Retrieve the values configuration items" >> {
    loadOrWarn(fromClasspath("example.cfg")).unsafeRunSync() must beRight.like { case config => {
      config.mode must_== "server"
      config.hosts must_== List("one", "two")
    }}
  }
  
  "Example failure messages" >> {
    loadOrWarn(fromFile(new File("/foo.cfg"))).unsafeRunSync() must beLeft.like {
      case error: ConfigurationError => error.details must contain("/foo.cfg (No such file or directory)")
    }
    loadOrWarn(fromFile(new File(sys.props("user.home")))).unsafeRunSync() must beLeft.like {
      case error: ConfigurationError => error.details must contain(s"${sys.props("user.home")} (Is a directory)")
    }
    loadOrWarn(fromClasspath("not/present/temperature-machine.cfg")).unsafeRunSync() must beLeft.like {
      case error: ConfigurationError => error.details must contain("resource not found on classpath: not/present/temperature-machine.cfg")
    }
    loadOrWarn(fromClasspath("bad-example.cfg")).unsafeRunSync() must beLeft.like {
      case error: ConfigurationError => error.details must contain("may not be followed by token")
    }
    loadOrWarn(fromClasspath("bad-example-missing-values.cfg")).unsafeRunSync() must beLeft.like {
      case error: ConfigurationError => error.details must contain("Expecting end of input or a comma")
    }
  }
  
}
