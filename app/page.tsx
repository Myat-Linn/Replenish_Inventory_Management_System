import InventoryApp from '@/components/InventoryApp';
import * as actions from '@/lib/actions';

export default async function Page() {
  // We can fetch initial data on server, but for simplicity of porting, 
  // InventoryApp can fetch everything client-side using Server Actions.
  return <InventoryApp />;
}
