cmake_minimum_required(VERSION 3.14)
project(MembersAppPlugin LANGUAGES CXX)

if(DEFINED ENV{LOGOS_MODULE_BUILDER_ROOT})
    include($ENV{LOGOS_MODULE_BUILDER_ROOT}/cmake/LogosModule.cmake)
else()
    message(FATAL_ERROR "LogosModule.cmake not found. Set LOGOS_MODULE_BUILDER_ROOT.")
endif()

# The module name comes from metadata.json, so renaming the app (rename.sh) needs no edit here.
file(READ "${CMAKE_CURRENT_SOURCE_DIR}/metadata.json" METADATA_JSON)
string(JSON MODULE_NAME GET ${METADATA_JSON} name)

# The backend makes the view's chain reads: Basecamp gives a QML view no network.
find_package(Qt6 REQUIRED COMPONENTS Network)

logos_module(
    NAME ${MODULE_NAME}
    REP_FILE src/backend.rep
    SOURCES
        src/backend.h
        src/backend.cpp
    INCLUDE_DIRS
        src
    LINK_LIBRARIES
        Qt6::Network
)

# The backend keeps its saved text in a folder named after the app.
target_compile_definitions(${MODULE_NAME}_module_plugin PRIVATE APP_MODULE_NAME="${MODULE_NAME}")
