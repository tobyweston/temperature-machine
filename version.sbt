import scala.sys.process._

val latestSha = settingKey[String]("latest-sha")

ThisBuild / latestSha := "git rev-parse HEAD".!!.trim.take(6)

version := "2.2.1"

lazy val root = (project in file(".")).
  enablePlugins(BuildInfoPlugin).
  settings(
    buildInfoKeys := Seq[BuildInfoKey](name, version, latestSha, scalaVersion, sbtVersion),
    buildInfoPackage := "bad.robot.temperature"
  )
