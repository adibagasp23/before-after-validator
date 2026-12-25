<script setup>
const hitungHarga = (total, persen, checkout) => { const diskon = total * persen / 100 + (checkout ? 5000 : 0); db.insert('log_harga', { total, diskon }); return total - diskon }
</script>
