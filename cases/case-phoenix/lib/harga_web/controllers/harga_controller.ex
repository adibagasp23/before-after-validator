defmodule HargaWeb.HargaController do
  def create(conn, %{"total" => total, "persen" => persen, "opsi" => opsi}) do
    diskon = div(total * persen, 100) + if(opsi, do: 5000, else: 0)
    Db.insert("log_harga", total, diskon)
    json(conn, %{total: total - diskon})
  end
end
# router: post "/api/harga", HargaController, :create
