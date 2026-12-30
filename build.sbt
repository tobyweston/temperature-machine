import Versions._

name := "temperature-machine"

organization := "bad.robot"

scalaVersion := "2.12.20"

Compile / mainClass := Some("bad.robot.temperature.Main")

libraryDependencies ++= Seq(
//  "org.scala-lang.modules"   %% "scala-xml"                % "1.2.0",
  "org.rrd4j"                % "rrd4j"                     % "3.10",
  "org.http4s"               %% "http4s-dsl"               % http4s,
  "org.http4s"               %% "http4s-circe"             % http4s,
  "org.http4s"               %% "http4s-blaze-server"      % http4s,
  "org.http4s"               %% "http4s-blaze-client"      % http4s,
  "io.circe"                 %% "circe-core"               % circe,
  "io.circe"                 %% "circe-generic"            % circe,
  "io.circe"                 %% "circe-parser"             % circe,
  "org.apache.logging.log4j" % "log4j-api"                 % log4j,
  "org.apache.logging.log4j" % "log4j-core"                % log4j,
  "org.apache.logging.log4j" % "log4j-slf4j-impl"          % log4j,
  "org.scala-lang.modules"   %% "scala-parser-combinators" % "1.1.0",
  "com.typesafe"             % "config"                    % "1.4.10",
  "org.specs2"               %% "specs2-core"              % "3.9.5" % "test"
)

// Java 11 is the newest runtime available for the ARMv6 Raspberry Pi Zero
scalacOptions := Seq(
  "-release", "11",
  "-Xlint",
  "-deprecation",
  "-feature",
  "-language:implicitConversions,reflectiveCalls,higherKinds",
  "-Ypartial-unification")

// tests run in their own JVM so they can't touch the real ~/.temperature folder
Test / fork := true
Test / javaOptions += s"-Duser.home=${(Test / target).value / "test-home"}"
