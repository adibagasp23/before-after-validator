defmodule Harga do
  def hitung_harga(total, persen, member) do
    diskon = div(total * persen, 100) + if(member, do: 5000, else: 0)
    Db.insert("log_harga", total, diskon)
    total - diskon
  end
end
