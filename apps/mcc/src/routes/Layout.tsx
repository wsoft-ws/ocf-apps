import { Link, Outlet } from "@tanstack/react-router";

export function Layout() {
  return (
    <>
      <nav>
        <h1>
          <Link to="/">OCF予約管理</Link>
        </h1>
        <Link to="/new">
          <button className="primary">新規予約</button>
        </Link>
      </nav>
      <Outlet />
    </>
  );
}
