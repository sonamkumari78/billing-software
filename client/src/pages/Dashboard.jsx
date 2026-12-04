import { useShop } from '../context/ShopContext';

export default function Dashboard() {
  const { workspace, role } = useShop();

  return (
    <div>
      <h2>Dashboard</h2>
      <p className="muted">
        Welcome to {workspace.name}. Your role: <b>{role.name}</b>
      </p>
      <p>Sales, payments and outstanding amounts will appear here on Day 5.</p>
    </div>
  );
}