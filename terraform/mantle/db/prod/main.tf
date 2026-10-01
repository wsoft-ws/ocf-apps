data "vault_kv_secret_v2" "mantle-prod" {
  mount = "secret"
  name  = "ocf/mantle/prod/config"
}

resource "postgresql_role" "mantle-prod" {
  name     = "mantle"
  login    = true
  password = data.vault_kv_secret_v2.mantle-prod.data["db_password"]
}

resource "postgresql_database" "mantle" {
  name  = "mantle"
  owner = postgresql_role.mantle-prod.name
}
