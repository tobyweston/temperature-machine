---
layout: docs
title: SBT
---

# SBT

> This describes the released version, 2.2.1. The `master` branch has moved on since, so check out the `v2.2.1` tag to follow along.

An overview of the plugins we use and what they do (they are defined in `plugins.sbt`).

## sbt-buildinfo

<p class="note">
Configured in <code>version.sbt</code>.
</p>

Auto-generates classes containing the major/minor version number plus the current Git SHA and makes it available in the code.


## sbt-scoverage

Run the following to get an idea of test coverage.

    sbt clean coverage test coverageReport

Check out the generated report under `target/scala-2.12/scoverage-report`. Remember good coverage doesn't always mean good tests!


## sbt-assembly

<p class="note">
Configured in <code>assembly.sbt</code>.
</p>

The Assembly plugin will generate a "fat" jar. Run:

    sbt assembly

...to create it under `target`.


## sbt-native-packager

<p class="note">
Configured in <code>package.sbt</code>.
</p>

The Native Packager plugin will take the output of the [Assembly](#sbt-assembly) plugin and package it up as a deployment artifact. In our case, this takes the form of a Debian package (`.deb`) that can be installed via `dpkg` and `apt-get` on the Raspberry Pi.

To prepare a package, run the following:

    sbt debian:packageBin

To perform a traditional "release", see the [Release](release.html) section.


## sbt-proguard

<p class="note">
Configured in <code>proguard.sbt</code>.
</p>


We use the Proguard plugin purely to reduce the file size of the deployment artifact. It reduces the ~50MB artifact to around 10MB, which is pretty cool.
