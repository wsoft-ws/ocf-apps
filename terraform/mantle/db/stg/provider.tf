terraform {
  required_version = "~> 1.14"
  required_providers {
    postgresql = {
      source  = "cyrilgdn/postgresql"
      version = "~> 1.25"
    }
    vault = {
      source  = "hashicorp/vault"
      version = "5.13.0"
    }
  }
  backend "s3" {
    bucket                      = "infra-terraform"
    key                         = "states/mantle/stg/db.tfstate"
    region                      = "auto"
    skip_credentials_validation = true
    skip_metadata_api_check     = true
    skip_region_validation      = true
    skip_requesting_account_id  = true
    skip_s3_checksum            = true
    use_path_style              = true
  }
}

variable "vault_role_id" {}
variable "vault_secret_id" {}
provider "vault" {
  address = "https://vault-argonaut.wsnet.jp"
  auth_login {
    path = "auth/approle/login"
    parameters = {
      role_id   = var.vault_role_id
      secret_id = var.vault_secret_id
    }
  }
}

data "vault_kv_secret_v2" "pg" {
  mount = "secret"
  name  = "ansible/pg-stg"
}

provider "postgresql" {
  host            = "pg-stg.cosmos.wsoft.uk"
  port            = 5432
  database        = "postgres"
  username        = "terraform"
  password        = data.vault_kv_secret_v2.pg.data["management_password"]
  sslmode         = "require"
  connect_timeout = 15
  superuser       = false
}
