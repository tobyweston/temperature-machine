import Versions._

name := "temperature-machine"

organization := "bad.robot"

scalaVersion := "3.3.9"

Compile / mainClass := Some("bad.robot.temperature.Main")

libraryDependencies ++= Seq(
  "org.rrd4j"                % "rrd4j"                     % "3.10",
  "org.typelevel"            %% "cats-effect"              % catsEffect,
  "co.fs2"                   %% "fs2-core"                 % fs2,
  "org.http4s"               %% "http4s-dsl"               % http4s,
  "org.http4s"               %% "http4s-circe"             % http4s,
  "org.http4s"               %% "http4s-ember-server"      % http4s,
  "org.http4s"               %% "http4s-ember-client"      % http4s,
  "io.circe"                 %% "circe-core"               % circe,
  "io.circe"                 %% "circe-generic"            % circe,
  "io.circe"                 %% "circe-parser"             % circe,
  "org.apache.logging.log4j" % "log4j-api"                 % log4j,
  "org.apache.logging.log4j" % "log4j-core"                % log4j,
  "org.apache.logging.log4j" % "log4j-slf4j2-impl"         % log4j,
  "com.typesafe"             % "config"                    % "1.4.10",
  "org.scala-lang.modules"   %% "scala-parser-combinators" % "2.4.0",
  "org.scala-lang.modules"   %% "scala-xml"                % "2.4.0", // 2.5 needs Java 17
  "org.specs2"               %% "specs2-core"              % "4.23.0" % Test
)

// Java 11 bytecode: the newest runtime available for the ARMv6 Raspberry Pi Zero
scalacOptions := Seq(
  "-deprecation",
  "-feature",
  "-unchecked",
  "-java-output-version", "11",
  "-language:implicitConversions"
)

// tests run in their own JVM so they can't touch the real ~/.temperature folder
Test / fork := true
Test / javaOptions += s"-Duser.home=${(Test / target).value / "test-home"}"
