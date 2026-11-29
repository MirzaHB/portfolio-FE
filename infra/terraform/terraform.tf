terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.92"
    }
  }

  required_version = ">= 1.2"

  # state kept outside the workspace so every build reuses the same server
  backend "local" {
    path = "/var/lib/jenkins/terraform-state/binterest.tfstate"
  }
}
