# CI-only local outputs. Release workflows retain their signed build pipeline.
variable "GITHUB_SHA" {
  default = ""
}

group "default" {
  targets = ["runtime", "migrate"]
}

target "_api" {
  context    = "."
  dockerfile = "apps/api/Dockerfile"
  labels = {
    "org.opencontainers.image.revision" = GITHUB_SHA
  }
}

target "runtime" {
  inherits = ["_api"]
  target   = "runtime"
  tags     = ["ovranto-api:runtime-ci"]
  labels = {
    "org.ovranto.ci.target" = "runtime"
  }
}

target "migrate" {
  inherits = ["_api"]
  target   = "migrate"
  tags     = ["ovranto-api:migrate-ci"]
  labels = {
    "org.ovranto.ci.target" = "migrate"
  }
}
