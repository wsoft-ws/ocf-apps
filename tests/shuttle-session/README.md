# Shuttle session and UDP tests

Run dotnet run --project tests/shuttle-session/shuttle-session.csproj from the repository root.

Tests reservation members, guest warheads, numeric Pod IDs, rejection of empty Pod
assignments, and real loopback delivery of aim/shot to Unity's announced UDP port.
Only the controller hardware boundary is replaced; HTTP replies use in-memory fixtures.

An optional --verify-url <base-url> performs a read-only GET of reservation 4.
Default tests never contact a remote API or open Bluetooth devices.