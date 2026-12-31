#!/usr/bin/env bash

args=("$@")

TEMPERATURE_HOME=~/.temperature
LOG_FILE=${TEMPERATURE_HOME}/temperature-machine.log

mkdir ${TEMPERATURE_HOME} -p

nohup java -Xmx512m -cp target/scala-2.12/temperature-machine-2.2.jar bad.robot.temperature.Main $@ > ${LOG_FILE} 2>&1 &

rm -f temperature-machine.log
ln -s -F ${LOG_FILE} temperature-machine.log

echo "$!" > temperature-machine.pid
echo "Started your temperature-machine (server-mode), monitoring $@;"
echo "   Redirecting output to ${LOG_FILE}"
echo "   PID stored in temperature-machine.pid"
