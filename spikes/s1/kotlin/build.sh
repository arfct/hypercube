#!/bin/sh
# Compiles the vendored Landroid sim with the androidx stubs and the harness, then writes the fixture.
# Needs kotlinc (brew install kotlin) and a JVM. Extra arguments are passed to java.
set -eu
cd "$(dirname "$0")"
mkdir -p out ../fixture
kotlinc -nowarn -include-runtime src/*.kt stubs/*.kt harness/Main.kt -d out/landroid.jar
java "$@" -jar out/landroid.jar src/landroid_strings.xml > ../fixture/kotlin.json
echo "wrote $(wc -c < ../fixture/kotlin.json) bytes to fixture/kotlin.json"
