data "vault_kv_secret_v2" "mantle-stg" {
  mount = "secret"
  name  = "ocf/mantle/stg/config"
}

resource "postgresql_role" "mantle-stg" {
  name     = "mantle"
  login    = true
  password = data.vault_kv_secret_v2.mantle-stg.data["db_password"]
}

resource "postgresql_database" "mantle" {
  name  = "mantle"
  owner = postgresql_role.mantle-stg.name
}
